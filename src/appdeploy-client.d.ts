// Type declarations for @appdeploy/client, which is injected by the AppDeploy
// hosted runtime and is intentionally not an ordinary npm dependency.
// The local development stub at src/stubs/appdeploy-client.ts implements the
// same surface; a real platform-provided package ships its own richer types.
declare module '@appdeploy/client' {
  export type ApiResponse<T = any> = { data: T };

  export const api: {
    get<T = any>(url: string, config?: any): Promise<ApiResponse<T>>;
    post<T = any>(url: string, data?: any, config?: any): Promise<ApiResponse<T>>;
    put<T = any>(url: string, data?: any, config?: any): Promise<ApiResponse<T>>;
    patch<T = any>(url: string, data?: any, config?: any): Promise<ApiResponse<T>>;
    delete<T = any>(url: string, config?: any): Promise<ApiResponse<T>>;
  };

  export type AppDeployUser = {
    userId: string;
    email?: string;
    name?: string;
    picture?: string;
  };

  export const auth: {
    getUser(): Promise<AppDeployUser | null>;
    signInWithRedirect(options?: Record<string, any>): Promise<void>;
    signInWithPassword(email: string, password: string): Promise<void>;
    signUpWithPassword(
      email: string,
      password: string,
      metadata?: Record<string, unknown>
    ): Promise<{ needsEmailConfirmation: boolean }>;
    resetPasswordForEmail(email: string, redirectTo: string): Promise<void>;
    updatePassword(password: string): Promise<void>;
    signOut(): Promise<void>;
    onAuthStateChanged(
      callback: (user: AppDeployUser | null, event?: string) => void
    ): () => void;
  };

  export const notifications: {
    subscribe(): Promise<void>;
    onMessage(handler: () => void): () => void;
  };

  export const ws: {
    connect(options?: any): {
      connectionId: string | null;
      ready: Promise<unknown>;
      onMessage(handler: (message: any) => void): void;
      onClose(handler: () => void): void;
      onError(handler: () => void): void;
      disconnect(): void;
    };
  };

  export const isDemoMode: boolean | undefined;

  const appdeploy: {
    api: typeof api;
    auth: typeof auth;
    notifications: typeof notifications;
    ws: typeof ws;
  };

  export default appdeploy;
}
