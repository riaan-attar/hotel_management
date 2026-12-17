import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-4xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="mt-3 text-muted">The cottage or page you&apos;re looking for isn&apos;t here.</p>
      <Link href="/cottages" className="btn btn-primary mt-6">See all cottages</Link>
    </div>
  );
}
