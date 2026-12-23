-- Public numbers (ALG-5001, BO-3001, ...) start above the ones used by the sample data.
ALTER SEQUENCE "orders_number_seq" RESTART WITH 5001;
ALTER SEQUENCE "users_number_seq" RESTART WITH 9001;
ALTER SEQUENCE "businesses_number_seq" RESTART WITH 3001;
ALTER SEQUENCE "disputes_number_seq" RESTART WITH 1001;
ALTER SEQUENCE "reviews_number_seq" RESTART WITH 1001;

ALTER TABLE "orders" ADD CONSTRAINT "orders_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_budget_range" CHECK ("budget_min" >= 0 AND "budget_max" >= "budget_min");
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_quantity_positive" CHECK ("quantity" > 0 AND "amount" >= 0);
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_range" CHECK ("rating" BETWEEN 1 AND 5);

-- The audit log can only grow.
CREATE FUNCTION "audit_log_is_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log rows cannot be changed or deleted';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "audit_log_append_only" BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_is_append_only"();
