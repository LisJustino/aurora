-- A função de envio cria e lê as chaves de aviso e tira aparelhos que não existem mais.
-- Em produção o service_role não recebe permissão automática nas tabelas novas.
grant select, insert on table public.push_server_keys to service_role;
grant select, delete on table public.push_subscriptions to service_role;
