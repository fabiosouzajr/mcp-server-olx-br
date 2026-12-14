# OLX Brasil Search

Finding and reading what people offer for sale on olx.com.br.

## Language

**Listing**:
A single offer published on OLX Brasil, identified by its list id.
_Avoid_: Ad, post, advertisement (an advertising slot is not a Listing)

**State**:
One of Brazil's 27 federative units, named by its two-letter code (UF).
_Avoid_: Province, UF code as a separate concept

**City**:
A Brazilian municipality within a State, named in plain Portuguese as a person would say it.
_Avoid_: Town, municipality slug, location

**Region**:
OLX's own grouping of Cities inside a State. It is part of how OLX addresses a City and is never something a person searches by.
_Avoid_: Area, metro area

**Zone**:
A named part of a very large City, such as São Paulo. It occurs only inside OLX's own addresses; nobody searches by it, because OLX does not narrow results by it.
_Avoid_: District, borough

**Neighbourhood**:
The part of a City where a Listing is. It describes a Listing and is not a search criterion.
_Avoid_: Bairro, district
