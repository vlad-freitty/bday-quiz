import { Player } from '@/components/Player';

export default async function JoinByCode({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Player initialCode={code.replace(/\D/g, '').slice(0, 4)} />;
}
