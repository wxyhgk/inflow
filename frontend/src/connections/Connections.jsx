import ConnectionsView from "./ConnectionsView.jsx";
import ConnectionView from "./ConnectionView.jsx";

export default function Connections({ connectionId }) {
  return connectionId ? <ConnectionView connectionId={connectionId} /> : <ConnectionsView />;
}
