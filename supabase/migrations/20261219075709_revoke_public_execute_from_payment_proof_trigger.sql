-- The function is invoked only by the AFTER INSERT trigger on public.payment_proofs.
-- Prevent direct execution through the exposed Supabase RPC API.
REVOKE EXECUTE ON FUNCTION public.route_payment_proof_notification() FROM PUBLIC, anon, authenticated;
