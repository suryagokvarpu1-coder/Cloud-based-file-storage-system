import React from 'react';
import { SharePageContent } from '@/components/SharePageContent';

export function generateStaticParams() {
  return [{ token: 'preview' }];
}

export default function PublicSharePage() {
  return <SharePageContent />;
}
