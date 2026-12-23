import type { Metadata } from 'next';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'YUKTY · Futuristic ATS Scanner Portal',
  description:
    'Futuristic Yukty ATS scanner portal with transparent rubric scoring, strongest & changing points, Grammarly-style feedback, and clean PDF/DOCX export.',
  icons: {
    icon: '/yukty-particle-y.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="yukty-cosmos-bg min-h-screen font-sans text-zinc-100 antialiased selection:bg-[#f5d061]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
