"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { ItemCard, useCustomer } from "@/components/customer";
import { Button, Empty, Spinner } from "@/components/ui";
import { useData } from "@/lib/client";

export default function FavouritesPage() {
  const { favourites, setFavourites } = useCustomer();
  const { data } = useData("/api/customer/home", "customer");

  useEffect(() => {
    if (data) setFavourites(data.favourites);
  }, [data, setFavourites]);

  if (!data) return <Spinner />;
  const items = data.items.filter((i: any) => favourites.includes(i.id));
  return (
    <div className="px-4">
      <h1 className="mb-3 text-2xl font-extrabold tracking-tight text-navy-900">Favourites</h1>
      {items.length ? (
        <div className="grid gap-3 md:grid-cols-2">{items.map((i: any) => <ItemCard key={i.id} item={i} showCanteen />)}</div>
      ) : (
        <Empty icon={<Heart className="h-10 w-10" />} title="No favourites yet" body="Tap the heart on any dish to reorder it in seconds." action={<Link href="/app"><Button>Browse canteens</Button></Link>} />
      )}
    </div>
  );
}
