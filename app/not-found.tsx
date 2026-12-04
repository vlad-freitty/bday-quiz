import Link from 'next/link';

export default function NotFound() {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
      <div className="stack" style={{ alignItems: 'center', gap: 16 }}>
        <span style={{ fontSize: '3rem', lineHeight: 1 }}>🎈</span>
        <h1 className="heading-4">Такої сторінки немає</h1>
        <p className="body-3 muted">Можливо, посилання застаріло. Відскануй QR код на екрані ще раз.</p>
        <Link href="/" className="btn btn-primary button-md">
          Ввести код гри
        </Link>
      </div>
    </main>
  );
}
