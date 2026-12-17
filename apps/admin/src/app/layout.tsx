import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dating | Operations',
  description: 'Restricted operations console for platform safety and administration.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
