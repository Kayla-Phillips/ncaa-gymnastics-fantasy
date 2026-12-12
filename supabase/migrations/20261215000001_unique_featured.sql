-- A meet can be featured only once per week (a double tap on the admin page used to add it twice).
create unique index props_one_winner_per_meet on props (week_id, meet_id) where kind = 'meet_winner';
