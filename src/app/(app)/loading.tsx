export default function AppLoading() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Memuat halaman">
      <div className="h-8 w-48 rounded-xl bg-[#EFEAD6]" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="h-28 rounded-2xl bg-[#EFEAD6] border-2 border-ink/15" />
        <div className="h-28 rounded-2xl bg-[#EFEAD6] border-2 border-ink/15" />
        <div className="h-28 rounded-2xl bg-[#EFEAD6] border-2 border-ink/15" />
      </div>
      <div className="h-56 rounded-2xl bg-[#EFEAD6] border-2 border-ink/15" />
    </div>
  );
}
