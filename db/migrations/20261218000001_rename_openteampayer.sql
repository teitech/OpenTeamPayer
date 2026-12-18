-- Neuer Produktname: in den Mail-Vorlagen "TeamPayer" durch "OpenTeamPayer" ersetzen.
update public.mail_templates
   set subject = replace(subject, 'TeamPayer', 'OpenTeamPayer'),
       body = replace(body, 'TeamPayer', 'OpenTeamPayer')
 where (subject like '%TeamPayer%' or body like '%TeamPayer%')
   and subject not like '%OpenTeamPayer%' and body not like '%OpenTeamPayer%';
