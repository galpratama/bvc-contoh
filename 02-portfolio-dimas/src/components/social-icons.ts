import type { IconType } from "react-icons";
import { FaLinkedin } from "react-icons/fa6";
import { SiDribbble, SiGithub, SiX } from "react-icons/si";
import type { socials } from "@/content";

export const socialIcons: Record<(typeof socials)[number]["icon"], IconType> = {
  github: SiGithub,
  linkedin: FaLinkedin,
  x: SiX,
  dribbble: SiDribbble,
};
