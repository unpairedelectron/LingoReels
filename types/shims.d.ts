// Temporary module shims to satisfy TypeScript until full type resolution with moduleResolution Bundler is stable.
// Remove once TS resolves native types after clean install.
// Provides minimal any exports to unblock build.

declare module 'next-auth/react' {
  export const signIn: any;
  export const signOut: any;
  export const useSession: any;
  export const SessionProvider: any;
}

declare module 'next-auth/middleware' {
  const _default: any;
  export default _default;
}

declare module '@aws-sdk/client-s3' {
  export class S3Client { constructor(config?: any); send(command: any): Promise<any>; }
  export class PutObjectCommand { constructor(input: any); }
  export class GetObjectCommand { constructor(input: any); }
}
