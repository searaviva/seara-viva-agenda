# Agenda Seara Viva

Agenda anual do Ministério Seara Viva, online e atualizada em tempo real.

| Peça | Papel |
|---|---|
| **Supabase** (`seara-viva-agenda`, organização Ministério Seara Viva, São Paulo) | Banco, login por e-mail e regras de acesso (RLS). É aqui que mora a segurança. |
| **GitHub** | Guarda o código. Cada alteração vira uma versão. |
| **Vercel** | Publica o site e o link de calendário. Republica sozinho a cada envio ao GitHub. |

## Quem pode o quê
- **Pastor**: tudo, inclusive acessos e links de calendário.
- **Administração**: edita qualquer departamento e aprova pedidos.
- **Líder**: edita só os departamentos liberados. Se o evento chocar (mesmo local, ou Toda Igreja, no mesmo horário) com outro departamento, o **banco** manda para aprovação: evento novo fica "aguardando"; alteração de evento confirmado vira proposta e o horário antigo continua valendo até aprovar.
- **Leitor**: só vê.

Tudo o que muda fica no **histórico**, gravado pelo próprio banco (ninguém edita nem apaga).

## Link de calendário (um por pessoa)
`https://<site>/cal/<código>.ics` — a pessoa assina uma vez no celular e recebe as mudanças sozinha.
Desativar o link no app faz a agenda sumir do celular de quem assinou.

## Arquivos
- `index.html` — o app.
- `api/cal.js` — gera o calendário assinável. `api/ping.js` — mantém o Supabase acordado (cron diário da Vercel).
- `supabase/schema.sql` — banco, regras e funções. A carga inicial dos eventos não fica no repositório.

## Contratos do 9º Encontro de Casais 2027 (`/contratos`)
Contrato online: cada casal recebe um link exclusivo (`/contratos/c/<código>`), preenche a ficha, escolhe o pagamento e os dois assinam na tela. O PDF assinado fica disponível no mesmo link.
- `contratos/admin/` — painel do pastor (mesmo login por e-mail da agenda; acesso pela tabela `ct_admins`).
- `contratos/v/` — verificação pública pelo código impresso no PDF.
- `contratos/assets/contrato.js` — texto do contrato (versão base de 28/12/2026). CPF do representante, conta e contatos vêm do banco (`ct_config`), não ficam no código. Mudou o texto? Atualize também `ct_config.contrato_versao`.
- `supabase/contratos.sql` — tabelas `ct_*`, regras e funções. O casal só acessa o próprio contrato pelas funções com o código do link; ninguém anônimo lê as tabelas.
