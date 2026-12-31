// 署名。查不到出处的写「网传」，不当成名人说过的。
export function signed({ author, work, verified }) {
  if (!verified) return author && author !== "网传" ? `网传，${author}` : "网传";
  return work && !author.includes("《") ? `${author}《${work}》` : author;
}
