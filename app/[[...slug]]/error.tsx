"use client";
import { useRouter } from "next/navigation";
export default function PageError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <section className="wrap">
      <h2>We couldn’t load this page.</h2>
      <p role="alert">Community content is temporarily unavailable.</p>
      <button
        className="btn primary"
        onClick={() => {
          router.refresh();
          reset();
        }}
      >
        Try again
      </button>
    </section>
  );
}
