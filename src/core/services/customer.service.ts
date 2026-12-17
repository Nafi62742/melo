/**
 * Customer domain service: server-backed registration/login with offline localStorage
 * fallback, guest profile auto-creation from orders, and saved bKash TrxIDs.
 */
import { CustomerProfile } from '../models/customer.model';
import { EN } from '@/core/i18n/en';
import { DeliveryZone, OrderCustomerInfo } from '../models/order.model';
import { customerRepository, type PasswordResetRequestResult } from '../repositories/customer.repository';
import { adminRepository } from '../repositories/admin.repository';
import {
  hasErrors,
  normalizeBdPhone,
  normalizeEmail,
  validateLogin,
  validateRegistration,
} from '../utils/customer-validation.util';
import { hashLocalPassword, verifyLocalPassword } from '../utils/local-password.util';

/** Window event dispatched whenever the active customer session changes. */
export const CUSTOMER_AUTH_CHANGED_EVENT = 'melo_customer_auth_changed';

/** Outcome of sign-in or registration. `fieldErrors` keys match the form fields. */
export type AuthResult =
  | { ok: true; customer: CustomerProfile }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<string, string>> };

/**
 * CustomerService — Domain service for customer registration, login, and profile management.
 * Delegates all DB & storage I/O to CustomerRepository.
 */
class CustomerService {
  /** Returns the signed-in customer from localStorage, or `null` while an admin session is active. */
  getCurrentCustomer(): CustomerProfile | null {
    // If logged in as Admin, do not expose an active customer session simultaneously
    if (adminRepository.isSessionAuthenticated()) {
      return null;
    }
    return customerRepository.loadCurrentLocal();
  }

  /** Sets the active customer in localStorage, clears any admin session, and dispatches an auth event. */
  setCurrentCustomer(customer: CustomerProfile | null): void {
    if (customer) {
      // Clear any active admin session when logging in as a customer so roles never clash
      if (adminRepository.isSessionAuthenticated()) {
        adminRepository.setSessionAuthenticated(false);
      }
    }
    customerRepository.saveCurrentLocal(customer);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_CHANGED_EVENT, { detail: customer }));
    }
  }

  /**
   * Creates an account. The server validates every field, hashes the password and refuses
   * to take over an existing account. Without a database (local development) the account
   * is kept in this browser with a hashed password.
   */
  async register(params: {
    phone: string;
    fullName: string;
    password: string;
    email?: string;
    defaultAddress: string;
    deliveryZone?: DeliveryZone;
  }): Promise<AuthResult> {
    const adminEmail = adminRepository.getDefaultAdminEmail().toLowerCase();
    if (params.email && normalizeEmail(params.email) === adminEmail) {
      return { ok: false, fieldErrors: { email: EN.messages.emailNotAllowed } };
    }

    const deliveryZone = params.deliveryZone || 'inside_dhaka';
    const result = await customerRepository.registerViaApi({
      fullName: params.fullName,
      phone: params.phone,
      password: params.password,
      email: params.email,
      address: params.defaultAddress,
      deliveryZone,
    });
    if (result.status === 'ok') return this.signedIn(result.customer);
    if (result.status === 'error') return { ok: false, error: result.error, fieldErrors: result.errors };

    // Local mode: same rules as the server, account stored in this browser only.
    const fieldErrors = validateRegistration({ ...params, address: params.defaultAddress });
    if (hasErrors(fieldErrors)) return { ok: false, fieldErrors };
    const phone = normalizeBdPhone(params.phone) as string;
    const email = params.email?.trim() ? normalizeEmail(params.email) : undefined;
    const existing = customerRepository.loadAllLocal();
    if (existing.some((c) => c.phone === phone && c.passwordHash)) {
      return { ok: false, fieldErrors: { phone: EN.messages.phoneTaken } };
    }
    if (email && existing.some((c) => c.email === email && c.phone !== phone)) {
      return { ok: false, fieldErrors: { email: EN.messages.emailTaken } };
    }
    const profile: CustomerProfile = {
      id: `cust-${Date.now()}`,
      phone,
      email,
      fullName: params.fullName.trim().replace(/\s+/g, ' '),
      defaultAddress: params.defaultAddress.trim(),
      deliveryZone,
      savedTrxIds: [],
      createdAt: new Date().toISOString(),
    };
    customerRepository.saveLocalCustomer({ ...profile, passwordHash: await hashLocalPassword(params.password) });
    return this.signedIn(profile);
  }

  /** Signs in with a mobile number or email. The password is checked on the server. */
  async login(identifier: string, password: string): Promise<AuthResult> {
    const id = identifier.trim();
    if (normalizeEmail(id) === adminRepository.getDefaultAdminEmail().toLowerCase()) {
      return { ok: false, fieldErrors: { identifier: EN.messages.adminEmailHere } };
    }

    const result = await customerRepository.loginViaApi(id, password);
    if (result.status === 'ok') {
      customerRepository.saveLocalCustomer(result.customer);
      return this.signedIn(result.customer);
    }
    if (result.status === 'error') return { ok: false, error: result.error, fieldErrors: result.errors };

    // Local mode: check the hashed password saved in this browser.
    const fieldErrors = validateLogin({ identifier: id, password });
    if (hasErrors(fieldErrors)) return { ok: false, fieldErrors };
    const email = id.includes('@') ? normalizeEmail(id) : null;
    const phone = email ? null : normalizeBdPhone(id);
    const record = customerRepository
      .loadAllLocal()
      .find((c) => (email ? c.email?.toLowerCase() === email : c.phone === phone));
    if (record && (await verifyLocalPassword(password, record.passwordHash))) {
      const { passwordHash: _hash, ...profile } = record;
      void _hash;
      return this.signedIn(profile);
    }
    return { ok: false, error: EN.messages.wrongCredentials };
  }

  /** Emails a reset link for the account with this email or mobile number (answer never says if one exists). */
  requestPasswordReset(identifier: string, language: 'en' | 'bn'): Promise<PasswordResetRequestResult> {
    return customerRepository.requestPasswordResetViaApi(identifier.trim(), language);
  }

  /** Sets a new password from an emailed link and signs the customer in. */
  async resetPassword(token: string, password: string): Promise<AuthResult> {
    const result = await customerRepository.resetPasswordViaApi(token, password);
    if (result.status === 'ok') {
      customerRepository.saveLocalCustomer(result.customer);
      return this.signedIn(result.customer);
    }
    if (result.status === 'error') return { ok: false, error: result.error, fieldErrors: result.errors };
    return { ok: false, error: EN.messages.resetUnavailable };
  }

  private signedIn(customer: CustomerProfile): AuthResult {
    this.setCurrentCustomer(customer);
    return { ok: true, customer };
  }

  /** Reloads the signed-in customer's profile from the server (order count, money spent, TrxIDs). */
  async refreshCurrentCustomer(): Promise<CustomerProfile | null> {
    const current = this.getCurrentCustomer();
    if (!current) return null;
    const fresh = await customerRepository.fetchMeFromDb();
    if (!fresh || fresh.phone !== current.phone) return current;
    this.setCurrentCustomer(fresh);
    return fresh;
  }

  /** Remembers a bKash TrxID on the signed-in customer on this device (the server saves its own copy). */
  async addTrxIdToCustomer(phone: string, trxId: string): Promise<void> {
    const cleanTrx = trxId.trim().toUpperCase();
    if (!cleanTrx) return;

    const current = this.getCurrentCustomer();
    if (current && current.phone === phone.trim().replace(/\s+/g, '')) {
      const nextTrxIds = Array.from(new Set([cleanTrx, ...(current.savedTrxIds || [])]));
      const updated: CustomerProfile = {
        ...current,
        savedTrxIds: nextTrxIds,
      };
      this.setCurrentCustomer(updated);
      customerRepository.saveLocalCustomer(updated);
    }
  }

  /** Signs out here and expires the session cookie on the server. */
  logout(): void {
    this.setCurrentCustomer(null);
    void customerRepository.logoutOnServer();
  }

  /** Offline copy only: updates a customer's order stats on this device or creates a guest profile. */
  async ensureCustomerFromOrder(
    info: OrderCustomerInfo,
    orderTotal: number
  ): Promise<CustomerProfile> {
    const cleanPhone = info.phone.trim().replace(/\s+/g, '');

    // 1. Check if the customer already exists on this device
    const existing = customerRepository.loadAllLocal().find((c) => c.phone === cleanPhone) || null;

    if (existing) {
      const updated: CustomerProfile = {
        ...existing,
        fullName: info.fullName.trim() || existing.fullName,
        defaultAddress: info.address.trim() || existing.defaultAddress,
        deliveryZone: info.deliveryZone || existing.deliveryZone,
        totalOrders: (existing.totalOrders || 0) + 1,
        totalSpent: (existing.totalSpent || 0) + orderTotal,
      };
      customerRepository.saveLocalCustomer(updated);

      const current = this.getCurrentCustomer();
      if (current && current.phone === cleanPhone) {
        this.setCurrentCustomer(updated);
      }
      return updated;
    }

    // 2. Auto-create guest customer profile so order is tied to them
    const newProfile: CustomerProfile = {
      id: `cust-${Date.now()}`,
      phone: cleanPhone,
      email: info.email?.trim() || undefined,
      fullName: info.fullName.trim(),
      defaultAddress: info.address.trim(),
      deliveryZone: info.deliveryZone,
      totalOrders: 1,
      totalSpent: orderTotal,
      savedTrxIds: [],
      createdAt: new Date().toISOString(),
    };

    customerRepository.saveLocalCustomer(newProfile);

    // If no customer or admin session is currently active, persist this new profile as active session
    const active = this.getCurrentCustomer();
    if (!active && !adminRepository.isSessionAuthenticated()) {
      this.setCurrentCustomer(newProfile);
    }

    return newProfile;
  }

  /** Fetches all customers from Supabase, falling back to localStorage when offline or empty. */
  async getAllCustomers(): Promise<CustomerProfile[]> {
    const remote = await customerRepository.fetchAllFromDb();
    if (remote && Array.isArray(remote) && remote.length > 0) {
      return remote;
    }
    return customerRepository.loadAllLocal().map((c) => ({
      id: c.id,
      phone: c.phone,
      email: c.email,
      fullName: c.fullName,
      defaultAddress: c.defaultAddress,
      deliveryZone: c.deliveryZone,
      totalOrders: c.totalOrders ?? 0,
      totalSpent: c.totalSpent ?? 0,
      savedTrxIds: c.savedTrxIds || [],
      createdAt: c.createdAt,
    }));
  }
}

/** Singleton customer domain service. */
export const customerService = new CustomerService();
