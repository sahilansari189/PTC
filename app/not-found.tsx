import Link from "next/link";
export default function Missing() {
  return (
    <section className="wrap">
      <h2>404 / Path missing.</h2>
      <Link href="/">Return home ↗</Link>
    </section>
  );
}
