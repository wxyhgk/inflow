import { useLoad } from "../lib/app.jsx";
import { Avatar } from "../ui/index.js";
import { api } from "./api.js";
import { nameOf, stateOf } from "./bonds.js";
import "./bonds.css";

export const Rows = ({ bonds }) =>
  bonds.length > 0 && (
    <ul className="bonds-rows">
      {bonds.map((bond) => (
        <li key={bond.id} data-state={bond.state}>
          <a href={`#/bonds/${bond.id}`}>
            <span className="bonds-faces">
              {bond.people.slice(0, 4).map(({ user }) => (
                <Avatar key={user.id} user={user} size={40} />
              ))}
            </span>
            <strong>{nameOf(bond)}</strong>
            <span>{stateOf(bond)}</span>
          </a>
        </li>
      ))}
    </ul>
  );

// 「连接」页最上面：在一起的、等回答的和还没收起来的回忆
export function List() {
  const { data } = useLoad(api.bonds);
  return <Rows bonds={data?.filter((b) => !b.put_away) ?? []} />;
}

// 「连接」页最下面，不显眼的一行
export function AwayLink() {
  const { data } = useLoad(api.bonds);
  if (!data?.some((b) => b.put_away)) return null;
  return (
    <p className="bonds-away">
      <a href="#/bonds">收起来的回忆</a>
    </p>
  );
}
