import { JsonLd } from "@/components/layout/InfoPage";
import { Door } from "@/components/door/Door";
import { Entry } from "@/components/door/Entry";
import { founder, graph, organization, website } from "@/lib/site";

export default function Home() {
  return (
    <>
      <JsonLd data={graph(website, organization, founder)} />
      <Entry>
        <Door />
      </Entry>
    </>
  );
}
