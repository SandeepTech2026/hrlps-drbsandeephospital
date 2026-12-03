import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"] });

export default function PortalLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className={`min-h-screen bg-slate-50 dark:bg-slate-900 ${inter.className}`}>
      {children}
    </div>
  );
}
