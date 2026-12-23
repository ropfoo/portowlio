export default function ProjectTags({ tags }: { tags: string[] }) {
  return (
    <ul className='flex flex-wrap gap-2'>
      {tags.map((tag) => (
        <li key={tag} className='rounded-full bg-stoneowl px-3 py-1 text-sm'>
          {tag}
        </li>
      ))}
    </ul>
  );
}
