-- Week 5: a buyer can withdraw (delete) their own offer or rental application
-- while it is still pending. Once the seller/agent has answered it, it stays.
drop policy if exists "Withdraw offers" on public.offers;
create policy "Withdraw offers"
  on public.offers for delete
  to authenticated
  using (buyer_id = auth.uid() and status = 'pending');

drop policy if exists "Withdraw rental applications" on public.rental_applications;
create policy "Withdraw rental applications"
  on public.rental_applications for delete
  to authenticated
  using (buyer_id = auth.uid() and status = 'pending');
