"use client";

import { useEffect, useState } from "react";

/** « J-128 » calculé dans le navigateur : les pages mises en cache ne figent pas le décompte. */
export function ElectionCountdown({ date }: { date: string }) {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    setDays(Math.ceil((Date.parse(`${date}T06:00:00Z`) - Date.now()) / 86_400_000));
  }, [date]);
  return <>{days !== null && days > 0 ? `J-${days}` : "2027"}</>;
}
