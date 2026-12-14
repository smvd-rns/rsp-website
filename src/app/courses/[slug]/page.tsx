import { CourseDetailView } from "./_components/course-detail-view";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export default async function CourseDetailPage({ params }: PageProps) {
  const { slug } = await params;
  return <CourseDetailView slug={slug} />;
}
