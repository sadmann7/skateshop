import type { CSSProperties } from "react";

import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "react-email";

import type { StoreAlertEmailContent } from "@/lib/store-alert-email-content";

import { VariantName } from "@/components/variant-name";
import { splitIsolates } from "@/lib/order-email-content";

const colors = {
  page: "#F4F4F5",
  card: "#FFFFFF",
  text: "#0A0A0A",
  muted: "#71717A",
  footer: "#52525B",
  border: "#E4E4E7",
};

const fontFamily =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Arabic", "Geeza Pro", sans-serif';

export function StoreAlertEmail({
  content,
}: {
  content: StoreAlertEmailContent;
}) {
  const isRtl = content.direction === "rtl";
  const start = isRtl ? "right" : "left";
  const end = isRtl ? "left" : "right";
  const text: CSSProperties = { textAlign: start, color: colors.text };
  const muted: CSSProperties = { ...text, color: colors.muted };

  return (
    <Html lang={content.locale} dir={content.direction}>
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
        <style>
          {":root{color-scheme:light only;supported-color-schemes:light only;}"}
        </style>
      </Head>
      <Preview>{content.preview}</Preview>
      <Body
        dir={content.direction}
        lang={content.locale}
        style={{
          margin: 0,
          padding: "32px 12px",
          backgroundColor: colors.page,
          fontFamily,
          direction: content.direction,
        }}
      >
        <Container
          style={{
            maxWidth: 560,
            backgroundColor: colors.card,
            borderRadius: 12,
            border: `1px solid ${colors.border}`,
            overflow: "hidden",
          }}
        >
          <Section
            style={{
              backgroundColor: content.brand.accent,
              padding: "20px 28px",
            }}
          >
            <Row>
              <Column style={{ width: 40, verticalAlign: "middle" }}>
                {content.brand.logoUrl ? (
                  <Img
                    src={content.brand.logoUrl}
                    alt=""
                    width={36}
                    height={36}
                    style={{
                      borderRadius: 8,
                      backgroundColor: colors.card,
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  <Text
                    style={{
                      margin: 0,
                      width: 36,
                      height: 36,
                      lineHeight: "36px",
                      borderRadius: 8,
                      textAlign: "center",
                      fontSize: 18,
                      fontWeight: 700,
                      color: content.brand.accent,
                      backgroundColor: content.brand.accentForeground,
                    }}
                  >
                    {content.brand.initial}
                  </Text>
                )}
              </Column>
              <Column
                style={{
                  verticalAlign: "middle",
                  [isRtl ? "paddingRight" : "paddingLeft"]: 12,
                }}
              >
                <Text
                  style={{
                    margin: 0,
                    fontSize: 17,
                    fontWeight: 600,
                    textAlign: start,
                    color: content.brand.accentForeground,
                  }}
                >
                  {content.brand.name}
                </Text>
              </Column>
            </Row>
          </Section>

          <Section style={{ padding: "32px 28px 8px" }}>
            <Heading
              as="h1"
              style={{
                ...text,
                margin: "0 0 12px",
                fontSize: 24,
                lineHeight: "30px",
                fontWeight: 600,
              }}
            >
              <IsolatedText text={content.heading} />
            </Heading>
            <Text
              style={{ ...muted, margin: 0, fontSize: 15, lineHeight: "23px" }}
            >
              <IsolatedText text={content.intro} />
            </Text>
          </Section>

          <Section style={{ padding: "16px 28px 0" }}>
            {content.items.map((item, index) => (
              <Row
                key={index}
                style={{ borderTop: `1px solid ${colors.border}` }}
              >
                {item.imageUrl ? (
                  <Column style={{ width: 60, padding: "12px 0" }}>
                    <Img
                      src={item.imageUrl}
                      alt=""
                      width={48}
                      height={48}
                      style={{ borderRadius: 6, objectFit: "cover" }}
                    />
                  </Column>
                ) : null}
                <Column style={{ padding: "12px 0", verticalAlign: "middle" }}>
                  <Text style={{ ...text, margin: 0, fontSize: 14 }}>
                    {item.name}
                  </Text>
                  {item.variant ? (
                    <Text style={{ ...muted, margin: "2px 0 0", fontSize: 13 }}>
                      {/* The plain-text part drops markup, so it needs isolate characters. */}
                      {isRtl ? "\u2068" : null}
                      <VariantName name={item.variant} />
                      {isRtl ? "\u2069" : null}
                    </Text>
                  ) : null}
                </Column>
                <Column
                  style={{
                    padding: "12px 0",
                    verticalAlign: "middle",
                    textAlign: end,
                    whiteSpace: "nowrap",
                  }}
                >
                  <Text
                    style={{
                      ...text,
                      margin: 0,
                      fontSize: 14,
                      fontWeight: 600,
                      textAlign: end,
                    }}
                  >
                    {item.detail}
                  </Text>
                </Column>
              </Row>
            ))}
          </Section>

          <Section style={{ padding: "20px 28px 32px", textAlign: start }}>
            <Button
              href={content.action.href}
              style={{
                display: "inline-block",
                padding: "12px 20px",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
                backgroundColor: content.brand.accent,
                color: content.brand.accentForeground,
              }}
            >
              <IsolatedText text={content.action.label} />
            </Button>
          </Section>
        </Container>
        <Text
          style={{
            margin: "16px auto 0",
            maxWidth: 560,
            fontSize: 12,
            lineHeight: "18px",
            textAlign: "center",
            color: colors.footer,
          }}
        >
          <IsolatedText text={content.footer} />
        </Text>
        {content.unsubscribe ? (
          <Text
            style={{
              margin: "8px auto 0",
              maxWidth: 560,
              fontSize: 12,
              lineHeight: "18px",
              textAlign: "center",
            }}
          >
            <Link
              href={content.unsubscribe.href}
              style={{ color: colors.footer, textDecoration: "underline" }}
            >
              <IsolatedText text={content.unsubscribe.label} />
            </Link>
          </Text>
        ) : null}
      </Body>
    </Html>
  );
}

function IsolatedText({ text }: { text: string }) {
  return splitIsolates(text).map((part, index) =>
    part.isIsolated ? (
      <span key={index} style={{ whiteSpace: "nowrap" }}>
        {`\u2068${part.value}\u2069`}
      </span>
    ) : (
      part.value
    ),
  );
}
