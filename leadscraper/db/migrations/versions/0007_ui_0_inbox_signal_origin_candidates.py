"""ui-0: the inbox; the run that first recorded a signal; what discovered a candidate source

Revision ID: 0007
Revises: 0006
Create Date: 2026-10-15 11:00:00.000000
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0007'
down_revision: Union[str, Sequence[str], None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSONType = sa.JSON().with_variant(sa.dialects.postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        'inbox_items',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('workspace_id', sa.Integer(), nullable=False),
        sa.Column('kind', sa.String(length=40), nullable=False),
        sa.Column('title', sa.String(length=300), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('run_id', sa.Integer(), nullable=True),
        sa.Column('project_id', sa.Integer(), nullable=True),
        sa.Column('link', JSONType, nullable=False),
        sa.Column('dedup_key', sa.String(length=300), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'],
                                name=op.f('fk_inbox_items_project_id_projects'),
                                ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['run_id'], ['runs.id'], name=op.f('fk_inbox_items_run_id_runs'),
                                ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['workspace_id'], ['workspaces.id'],
                                name=op.f('fk_inbox_items_workspace_id_workspaces'),
                                ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_inbox_items')),
    )
    with op.batch_alter_table('inbox_items', schema=None) as batch_op:
        batch_op.create_index('ix_inbox_workspace_created', ['workspace_id', 'created_at'],
                              unique=False)
        batch_op.create_index(batch_op.f('ix_inbox_items_workspace_id'), ['workspace_id'],
                              unique=False)
    with op.batch_alter_table('signals', schema=None) as batch_op:
        batch_op.add_column(sa.Column('first_run_id', sa.Integer(), nullable=True))
        batch_op.create_index(batch_op.f('ix_signals_first_run_id'), ['first_run_id'],
                              unique=False)
        batch_op.create_foreign_key(batch_op.f('fk_signals_first_run_id_runs'), 'runs',
                                    ['first_run_id'], ['id'], ondelete='SET NULL')
    # A literal server default: SQLite adds the column in place and old rows read {}.
    with op.batch_alter_table('candidate_sources', schema=None) as batch_op:
        batch_op.add_column(sa.Column('discovered_by', JSONType, nullable=False,
                                      server_default='{}'))


def downgrade() -> None:
    with op.batch_alter_table('candidate_sources', schema=None) as batch_op:
        batch_op.drop_column('discovered_by')
    with op.batch_alter_table('signals', schema=None) as batch_op:
        batch_op.drop_constraint(batch_op.f('fk_signals_first_run_id_runs'), type_='foreignkey')
        batch_op.drop_index(batch_op.f('ix_signals_first_run_id'))
        batch_op.drop_column('first_run_id')
    with op.batch_alter_table('inbox_items', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_inbox_items_workspace_id'))
        batch_op.drop_index('ix_inbox_workspace_created')
    op.drop_table('inbox_items')
