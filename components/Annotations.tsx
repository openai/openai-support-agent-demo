export type Annotation = {
  type: "file_citation";
  file_id: string;
  filename: string;
};

export default function Annotations({
  annotations,
}: {
  annotations: Annotation[];
}) {
  const unique = new Map(
    annotations.map((item) => [item.file_id, item.filename]),
  );
  return (
    <div className="flex justify-end max-w-full overflow-x-auto gap-2 ml-28 mr-4 mt-2 mb-2">
      {Array.from(unique, ([id, filename]) => (
        <span
          key={id}
          className="inline-block text-nowrap px-3 py-1 rounded-full text-xs max-w-48 shrink-0 text-ellipsis overflow-hidden bg-[#ededed] text-zinc-500"
        >
          {filename}
        </span>
      ))}
    </div>
  );
}
