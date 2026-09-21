"use client";

import dynamic from "next/dynamic";

const LetterStudio = dynamic(
  () => import("@/components/letter-studio").then((mod) => mod.LetterStudio),
  {
    ssr: false,
    loading: () => <div className="desk" />,
  },
);

export default function Home() {
  return <LetterStudio />;
}