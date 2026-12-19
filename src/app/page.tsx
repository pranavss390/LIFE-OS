import { Shell } from "@/components/layout/Shell";
import { JsonLd } from "@/components/layout/InfoPage";
import { founder, graph, organization, website } from "@/lib/site";

export default function Home() {
  return (
    <>
      <JsonLd data={graph(website, organization, founder)} />
      <Shell />
    </>
  );
}
