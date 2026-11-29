import { Global, Injectable, Logger, Module, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { App, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';

@Injectable()
export class FirebaseAdminService {
  private readonly logger = new Logger(FirebaseAdminService.name);
  private app: App | null = null;
  private hasServiceAccount = false;

  constructor(private readonly config: ConfigService) {
    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.config.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = this.config.get<string>('FIREBASE_PRIVATE_KEY')?.replace(/\\n/g, '\n');
    const storageBucket = this.config.get<string>('FIREBASE_STORAGE_BUCKET');

    if (!projectId) {
      this.logger.log('Firebase Admin disabled (FIREBASE_PROJECT_ID not set)');
      return;
    }

    if (getApps().length > 0) {
      this.app = getApp();
      this.hasServiceAccount = Boolean(clientEmail && privateKey);
      return;
    }

    if (clientEmail && privateKey) {
      this.app = initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
        storageBucket: storageBucket || undefined,
      });
      this.hasServiceAccount = true;
      this.logger.log(`Firebase Admin initialized with service account (project: ${projectId})`);
    } else {
      this.app = initializeApp({
        projectId,
        storageBucket: storageBucket || undefined,
      });
      this.logger.log(`Firebase Admin initialized in ID-token verification mode (project: ${projectId})`);
    }
  }

  isEnabled(): boolean {
    return this.app !== null;
  }

  isStorageEnabled(): boolean {
    return this.app !== null && this.hasServiceAccount && Boolean(this.config.get<string>('FIREBASE_STORAGE_BUCKET'));
  }

  async verifyIdToken(idToken: string): Promise<DecodedIdToken> {
    if (!this.app) {
      throw new UnauthorizedException('Firebase authentication is not configured on the server');
    }
    try {
      return await getAuth(this.app).verifyIdToken(idToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired Firebase ID token');
    }
  }

  getStorageBucket(): any {
    if (!this.app || !this.hasServiceAccount) {
      throw new Error('Firebase Storage Admin requires FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY');
    }
    return getStorage(this.app).bucket();
  }
}

@Global()
@Module({
  providers: [FirebaseAdminService],
  exports: [FirebaseAdminService],
})
export class FirebaseModule {}
