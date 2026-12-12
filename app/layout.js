import "./globals.css";

export const metadata = {
  title: "Admin Randukuning",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
