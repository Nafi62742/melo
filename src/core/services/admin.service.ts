/**
 * Admin domain service: authentication, database health checks, and full-store
 * sync between localStorage and Supabase. Delegates all I/O to repositories.
 */
import { adminRepository, ADMIN_AUTH_CHANGED_EVENT, type AdminLoginResult } from '../repositories/admin.repository';
import { customerRepository } from '../repositories/customer.repository';
import { CUSTOMER_AUTH_CHANGED_EVENT } from './customer.service';
import { productService } from './product.service';
import { productTypeService } from './product-type.service';
import { orderService } from './order.service';
import { storeLinkService } from './store-link.service';

export { ADMIN_AUTH_CHANGED_EVENT };

/**
 * AdminService — Domain service for admin authentication, session state,
 * database connectivity checks, and full-store synchronization.
 * Delegates all DB & storage I/O to AdminRepository and domain services.
 */
class AdminService {
  getDefaultAdminEmail(): string {
    return adminRepository.getDefaultAdminEmail();
  }

  isAuthenticated(): boolean {
    return adminRepository.isSessionAuthenticated();
  }

  /** Updates admin session state; clears any active customer session when signing in. */
  setAuthenticated(authenticated: boolean): void {
    if (authenticated) {
      // Clear any active customer session so Admin and Customer roles never clash
      customerRepository.saveCurrentLocal(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_CHANGED_EVENT, { detail: null }));
      }
    }
    adminRepository.setSessionAuthenticated(authenticated);
  }

  /** Verifies credentials on the server (`/api/admin/login`) and starts a session. */
  async login(email: string, password: string): Promise<boolean> {
    return (await this.loginWithResult(email, password)) === 'ok';
  }

  /** Like `login`, but says why it failed ('invalid' credentials or server 'unavailable'). */
  async loginWithResult(email: string, password: string): Promise<AdminLoginResult> {
    const result = await adminRepository.checkCredentials(email, password);
    if (result === 'ok') {
      this.setAuthenticated(true);
    }
    return result;
  }

  /** Signs out here and expires the session cookie on the server. */
  logout(): void {
    this.setAuthenticated(false);
    void adminRepository.logoutOnServer();
  }

  /**
   * Checks the session cookie with the server and brings the local flag in line with it.
   * Returns whether the admin is signed in. When the server can't be reached, the local flag is kept.
   */
  async verifySession(): Promise<boolean> {
    const server = await adminRepository.fetchServerSession();
    if (server === null) return this.isAuthenticated();
    if (server !== this.isAuthenticated()) this.setAuthenticated(server);
    return server;
  }

  isDatabaseConfigured(): boolean {
    return adminRepository.isDatabaseConfigured();
  }

  async checkDatabaseConnection(): Promise<boolean> {
    return adminRepository.checkDatabaseConnection();
  }

  /** Pulls product types, products, orders, and store links from Supabase in parallel. */
  async syncAllFromDatabase() {
    const [syncedTypes, syncedProducts, syncedOrders, syncedLinks] = await Promise.all([
      productTypeService.syncFromDatabase(),
      productService.syncFromDatabase(),
      orderService.syncFromDatabase(),
      storeLinkService.syncFromDatabase(),
    ]);
    return {
      productTypes: syncedTypes,
      products: syncedProducts,
      orders: syncedOrders,
      storeLinks: syncedLinks,
    };
  }

  /** Pushes local product types, products, and store links up to Supabase. */
  async pushAllToDatabase(): Promise<boolean> {
    await productTypeService.pushAllToDatabase();
    const okProducts = await productService.pushAllToDatabase();
    await storeLinkService.pushAllToDatabase();
    return okProducts;
  }
}

/** Singleton admin domain service used by the admin dashboard. */
export const adminService = new AdminService();

