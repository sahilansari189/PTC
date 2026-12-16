export default function Loading() {
  return (
    <section className="wrap motion-safe:animate-pulse" role="status">
      Loading community…
      <div className="h-48 bg-neutral-800 rounded-xl mt-6" />
    </section>
  );
}
