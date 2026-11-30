import MoimApp from "@/components/MoimApp";
import { readMoimData } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await readMoimData();

  return (
    <MoimApp
      initialOrders={data.orders}
      initialPhotos={data.photos}
      setupError={data.setupError}
    />
  );
}
