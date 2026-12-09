import {
  BookOpen,
  Calendar,
  GraduationCap,
  Heart,
  HeartHandshake,
  HelpCircle,
  Info,
  type LucideIcon,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const navLinks: {
  href: string;
  Icon: LucideIcon;
  iconColorClass?: string;
  title: string;
}[] = [
    {
      href: "/books",
      Icon: BookOpen,
      title: "Books",
    },
    {
      href: "/faq",
      Icon: HelpCircle,
      title: "FAQ",
    },
    {
      href: "/about",
      Icon: Info,
      title: "About",
    },
    {
      href: "/contact-us",
      Icon: Mail,
      title: "Contact us",
    },
    {
      href: "http://cvms.radheshyamdas.com/",
      Icon: Heart,
      iconColorClass: "text-destructive",
      title: "Donate",
    },
    {
      href: "https://courses.radheshyamdas.com/",
      Icon: GraduationCap,
      title: "Online certified course",
    },
    {
      href: "/calendar",
      Icon: Calendar,
      title: "Calendar",
    },
    {
      href: "/get-involved",
      Icon: HeartHandshake,
      iconColorClass: "text-destructive",
      title: "Get Involved",
    },
  ];

interface NavLinksProps {
  onItemClick?: () => void;
}

export const NavLinks = ({ onItemClick }: NavLinksProps) => {
  return navLinks.map(({ href, Icon, iconColorClass, title }) => (
    <Link
      key={href}
      href={href}
      className="hover:text-primary transition-all flex items-center gap-1.5"
      aria-label={title}
      prefetch={false}
      onClick={onItemClick}
      {...(href.startsWith("http")
        ? { target: "_blank", rel: "noopener noreferrer" }
        : {})}
    >
      <Icon className={cn("w-4 h-4", iconColorClass)} />
      <span>{title}</span>
    </Link>
  ));
};
