import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";

// A page that isn't built yet.
export function Placeholder({ title }: Readonly<{ title: string }>) {
  return (
    <>
      <PageHeader title={title} purpose="This page comes next." />
      <Panel>
        <p className="text-slate">Nothing to show here yet.</p>
      </Panel>
    </>
  );
}
