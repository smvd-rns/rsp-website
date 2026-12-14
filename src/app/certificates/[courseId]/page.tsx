import { CertificateView } from "./_components/certificate-view";

type PageProps = {
  params: Promise<{ courseId: string }>;
};

export default async function CertificatePage({ params }: PageProps) {
  const { courseId } = await params;
  return <CertificateView courseId={courseId} />;
}
