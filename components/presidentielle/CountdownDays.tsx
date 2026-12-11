"use client";

import { useEffect, useState } from "react";

/** Nombre de jours avant une date, calculé dans le navigateur (les pages en cache ne le figent pas). */
export function CountdownDays({ date, initial }: { date: string; initial: number }) {
  const [days, setDays] = useState(initial);
  useEffect(() => {
    setDays(Math.max(0, Math.ceil((Date.parse(`${date}T06:00:00Z`) - Date.now()) / 86_400_000)));
  }, [date]);
  return <>{days}</>;
}
