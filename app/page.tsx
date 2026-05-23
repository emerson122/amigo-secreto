import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center font-mono">
      <div className="text-center">
        <div className="text-6xl mb-6">🎁</div>
        <h1 className="text-3xl font-black text-white mb-2">Amigo Secreto</h1>
        <p className="text-white/40 text-sm mb-8">Plataforma segura y privada</p>
        <Link
          href="/admin"
          className="inline-block px-6 py-3 bg-amber-400 text-black font-bold rounded-xl hover:bg-amber-300 transition-colors"
        >
          Ir al panel de administración →
        </Link>
      </div>
    </div>
  );
}
