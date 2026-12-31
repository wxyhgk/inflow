// 对面是不是现场的真人。这台电脑的主人在数据里也算演示人物，但演示人物不会主动找来。
export const isLive = ({ real, incoming }) => Boolean(real || incoming);

export const isGuest = (me) => !me.owner;

export const about = ({ city, bio }) => [city, bio].filter(Boolean).join("。");
