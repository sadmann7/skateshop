import type { CSSProperties } from "react";

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "react-email";

export interface SignInCodeEmailContent {
  locale: string;
  direction: "ltr" | "rtl";
  preview: string;
  storeName: string;
  accent: string;
  accentForeground: string;
  heading: string;
  intro: string;
  code: string;
  footer: string;
}

const colors = {
  page: "#F4F4F5",
  card: "#FFFFFF",
  text: "#0A0A0A",
  muted: "#71717A",
  border: "#E4E4E7",
};

const fontFamily =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Arabic", "Geeza Pro", sans-serif';

export function SignInCodeEmail({
  content,
}: {
  content: SignInCodeEmailContent;
}) {
  const start = content.direction === "rtl" ? "right" : "left";
  const text: CSSProperties = { textAlign: start, color: colors.text };

  return (
    <Html lang={content.locale} dir={content.direction}>
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>{content.preview}</Preview>
      <Body
        dir={content.direction}
        style={{
          margin: 0,
          padding: "32px 12px",
          backgroundColor: colors.page,
          fontFamily,
        }}
      >
        <Container
          style={{
            maxWidth: 480,
            backgroundColor: colors.card,
            borderRadius: 12,
            border: `1px solid ${colors.border}`,
            overflow: "hidden",
          }}
        >
          <Section
            style={{ backgroundColor: content.accent, padding: "18px 28px" }}
          >
            <Text
              style={{
                margin: 0,
                fontSize: 17,
                fontWeight: 600,
                textAlign: start,
                color: content.accentForeground,
              }}
            >
              {content.storeName}
            </Text>
          </Section>
          <Section style={{ padding: "28px 28px 32px" }}>
            <Heading
              as="h1"
              style={{
                ...text,
                margin: "0 0 12px",
                fontSize: 22,
                lineHeight: "28px",
                fontWeight: 600,
              }}
            >
              {content.heading}
            </Heading>
            <Text
              style={{
                ...text,
                margin: "0 0 20px",
                fontSize: 15,
                lineHeight: "23px",
                color: colors.muted,
              }}
            >
              {content.intro}
            </Text>
            <Text
              dir="ltr"
              style={{
                margin: 0,
                padding: "14px 0",
                borderRadius: 8,
                backgroundColor: colors.page,
                textAlign: "center",
                fontSize: 32,
                lineHeight: "40px",
                fontWeight: 700,
                letterSpacing: "0.3em",
                color: colors.text,
                fontFamily:
                  'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
              }}
            >
              {content.code}
            </Text>
          </Section>
        </Container>
        <Text
          style={{
            margin: "16px auto 0",
            maxWidth: 480,
            fontSize: 12,
            lineHeight: "18px",
            textAlign: "center",
            color: colors.muted,
          }}
        >
          {content.footer}
        </Text>
      </Body>
    </Html>
  );
}
