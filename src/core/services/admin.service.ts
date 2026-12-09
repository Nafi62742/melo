/**
 * Admin domain service: authentication, database health checks, and full-store
 * sync between localStorage and Supabase. Delegates all I/O to repositories.
 */
import { adminRepository, ADMIN_AUTH_CHANGED_EVENT } from '../repositories/admin.repository';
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

  /** Verifies credentials against default admin or Supabase `admins` and starts a session. */
  async login(email: string, password: string): Promise<boolean> {
    const isValid = await adminRepository.verifyCredentialsInDb(email, password);
    if (isValid) {
      this.setAuthenticated(true);
    }
    return isValid;
  }

  logout(): void {
    this.setAuthenticated(false);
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

