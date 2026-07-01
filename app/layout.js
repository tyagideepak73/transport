import './globals.css';

export const metadata = {
  title: 'Deepak Transport — Road Freight & Logistics, Gurugram',
  description:
    'Full-truckload, part-load and container freight across India from our Gurugram hub. Plan routes, check distance & travel time, and book in minutes.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
