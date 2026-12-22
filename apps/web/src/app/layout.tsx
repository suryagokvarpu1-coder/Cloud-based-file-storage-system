import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/auth-context';
import { ThemeProvider } from '@/context/theme-context';
import { ToastProvider } from '@/context/toast-context';
import { Footer } from '@/components/Footer';

export const metadata: Metadata = {
  title: 'CedarVault — Encrypted Cloud Storage & Collaboration',
  description: 'Secure, modern cloud file storage, sharing, analytics, and governance.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen flex flex-col antialiased selection:bg-[#1f6e4a]/20 selection:text-[#1f6e4a] dark:selection:bg-[#34a874]/25 dark:selection:text-[#34a874]">
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <div className="flex-1 flex flex-col">{children}</div>
              <Footer />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
