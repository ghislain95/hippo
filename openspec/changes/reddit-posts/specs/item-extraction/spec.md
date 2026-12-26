# item-extraction

## ADDED Requirements

### Requirement: A post of Reddit is read from its address and never opened
Hippo SHALL never load the page of a post of Reddit that the user shares. From a long address (`/r/<community>/comments/<id>/…`) it SHALL ask nothing. From a short one (`/r/<community>/s/<code>`) it SHALL make one request, to `www.reddit.com`, under its own name and the address policy of any page, without the query of the captured address; it SHALL stop at the first answer, read no body, and read the short title in the address the redirect gives, never asking for that address. The item SHALL be in `fallback`, without content, its site name « Reddit · r/<community> », its title the short title, else « Publication dans r/<community> ». A target that is not a post of the same community SHALL be ignored. A network outage SHALL leave the item waiting as any link. A kept news item SHALL first follow its own rules (RG-23, RG-27, RG-112, RG-125, RG-154).

#### Scenario: A long address asks nothing
- **GIVEN** a captured `https://www.reddit.com/r/example/comments/abc123/tuning_sqlite_on_a_small_nas/`
- **WHEN** it is extracted
- **THEN** no request was made, the item is `extracted` in `fallback` without content, titled `Tuning sqlite on a small nas`, and its site is `Reddit · r/example`

#### Scenario: A short address gives the title of its redirect
- **GIVEN** a captured `https://reddit.com/r/example/s/AbCdEf1234?share_id=x`, which redirects to the long address of a post of the same community
- **WHEN** it is extracted
- **THEN** one request was made, for `https://www.reddit.com/r/example/s/AbCdEf1234`, the long address was not asked, and the item has the short title of the long address

#### Scenario: A short address that leads to no post
- **GIVEN** short addresses that answer a page with `200`, a `404`, a redirect to a login page, a redirect to another site, and a redirect to a post of another community
- **WHEN** each is extracted
- **THEN** one request was made for each, no body was read, and each item is in `fallback` titled `Publication dans r/example`

#### Scenario: A short address during a network outage
- **GIVEN** a captured short address and a NAS without network
- **WHEN** the worker passes, then the network comes back
- **THEN** the item waited `queued`, then has the short title of its long address

#### Scenario: A kept news item of Reddit follows its own rules
- **GIVEN** an article of the edition kept, at the long address of a post, on a site whose `robots.txt` refuses the AI
- **WHEN** it is extracted
- **THEN** the item is link only and keeps the title of the edition

#### Scenario: The other pages of Reddit are read as any page
- **GIVEN** a captured `https://www.reddit.com/r/example/`
- **WHEN** it is extracted
- **THEN** its page was asked
