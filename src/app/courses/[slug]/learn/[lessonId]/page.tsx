import { CoursePlayer } from "../_components/course-player";

type PageProps = {
  params: Promise<{ slug: string; lessonId: string }>;
};

export default async function CourseLessonDeepLinkPage({ params }: PageProps) {
  const { slug, lessonId } = await params;
  return <CoursePlayer slug={slug} initialLessonId={lessonId} />;
}
