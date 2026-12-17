import { HomeStudio } from "@/components/home/HomeStudio";
import { HowItWorks } from "@/components/home/HowItWorks";
import { PricingTeaser } from "@/components/home/PricingTeaser";

export default function HomePage() {
  return (
    <>
      <HomeStudio />
      <HowItWorks />
      <PricingTeaser />
    </>
  );
}
