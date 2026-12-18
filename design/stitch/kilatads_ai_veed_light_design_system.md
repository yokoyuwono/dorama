---
name: "KilatAds AI — VEED Light"
description: "Clean, minimalist light-mode AI studio design system inspired by VEED.io: pure white canvas, soft-gray surfaces, crisp #E2E8F0 borders, deep charcoal ink, and high-contrast #9EFF00 lime-green accents."
---

## Overview

A bright, centered, high-clarity homepage design system for **KilatAds AI** inspired by **VEED.io**. Pure white space (`#FFFFFF`), crisp 1px slate borders (`#E2E8F0`), deep charcoal typography (`#0F172A`), and electric lime-green (`#9EFF00`) highlights keep the interactive AI prompt box as the unmistakable focal point above the fold.

## Colors

High-contrast light-mode palette pairing pure white (`#FFFFFF`) and soft-gray (`#F8FAFC`) surfaces with deep charcoal (`#0F172A`) text and vibrant lime-green (`#9EFF00`) accents.

```yaml
colors:
  lime-accent: "#9EFF00"
  lime-soft: "#ECFCCB"
  lime-hover: "#84CC16"
  light:
    primary: "#9EFF00"
    on-primary: "#0F172A"
    primary-container: "#ECFCCB"
    on-primary-container: "#0F172A"
    secondary: "#0F172A"
    on-secondary: "#FFFFFF"
    surface: "#FFFFFF"
    on-surface: "#0F172A"
    surface-card: "#F8FAFC"
    on-surface-card: "#0F172A"
    surface-container: "#F1F5F9"
    on-surface-container: "#334155"
    muted: "#64748B"
    outline: "#E2E8F0"
    outline-strong: "#CBD5E1"
    error: "#DC2626"
    on-error: "#FFFFFF"
```

## Typography

**Plus Jakarta Sans** powers bold, single-line hero headlines and section titles; **Inter** handles prompt inputs, pill labels, and navigation links with crisp legibility.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 44px
    fontWeight: 800
    lineHeight: 52px
    letterSpacing: -1.0px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 800
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
```

## Layout & Spacing

Centered single-column hero (max 820px prompt container inside a 1200px page grid) calibrated so the hero, interactive prompt box, and the top of the 5-card **"Gaya Iklan Populer"** strip fit cleanly in a 1024px desktop viewport.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 32px
```

## Elevation & Depth

Pure white (`#FFFFFF`) background with crisp 1px `#E2E8F0` borders and a soft ambient shadow on the centered prompt box.

## Shapes

Pill-shaped (`9999px`) mode toggles and CTA buttons paired with `16px` (`rounded-lg`) / `20px` (`rounded-xl`) prompt container and `12px` (`rounded-md`) vertical style cards.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Crisp `120ms` ease-out transitions on mode pills, quick-fill chips, and submit actions.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy

Direct, punchy Indonesian creator copy tailored to UMKM and TikTok/Shopee sellers.
