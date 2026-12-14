import { CoursePlayer } from "./_components/course-player";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export default async function CourseLearnPage({ params }: PageProps) {
  const { slug } = await params;
  return <CoursePlayer slug={slug} />;
}
