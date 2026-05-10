import './globals.css';

export const metadata = {
  title: 'Sheet Dash — Auto-dashboards from Google Sheets',
  description: 'Paste a Google Sheet URL, get a dashboard. No setup.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
