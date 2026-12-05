# Statistics
v1 has basic statistics, and M6 decides which. Deeper analytics come later.

- **S-1** Each system has its own statistics. Level statistics come from done levels, for example training days and
  intensity per target, and whether recovery was respected. Detail statistics come from the values of logs (done
  lines), for example volume, distance or duration. *(the examples are open; M6 decides)*
- **S-2** Plans (planned levels and plan lines) feed neither set. *(derived; plan-versus-done adherence is a candidate
  for later)*
- **S-3** Daily streak: a day counts when it has at least one done level or log. *(the user: a level counts; a log alone
  counting is derived)*
