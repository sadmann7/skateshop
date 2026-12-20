INSERT INTO "skateshop"."shipping_rate_translations" ("rate_id", "store_id", "locale", "name")
SELECT "rates"."id", "rates"."store_id", "demo"."locale", "demo"."translation"
FROM (VALUES
	('kickflip', 'Local pickup', 'es', 'Recogida en tienda'),
	('kickflip', 'Standard (5–7 days)', 'es', 'Estándar (5–7 días)'),
	('kickflip', 'Express (1–2 days)', 'es', 'Exprés (1–2 días)'),
	('rayo', 'توصيل داخل دبي', 'en', 'Delivery within Dubai'),
	('rayo', 'شحن لكل الإمارات', 'en', 'Shipping across the UAE')
) AS "demo" ("slug", "name", "locale", "translation")
JOIN "skateshop"."stores" ON "stores"."slug" = "demo"."slug" AND "stores"."is_demo"
JOIN "skateshop"."shipping_rates" AS "rates" ON "rates"."store_id" = "stores"."id" AND "rates"."name" = "demo"."name"
ON CONFLICT DO NOTHING;
